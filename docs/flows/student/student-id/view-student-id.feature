@flow:STU-ID-VIEW @role:student @ui-verified
Feature: View the digital student ID
  As a student I want to see my digital student ID with its verification code so that I can show who I am on campus.

  Background:
    Given I am signed in as a student and I open the "Student ID" page

  Scenario: Student sees their student ID
    Then I see "AARVETHU Digital Student ID" with my card
    And I see "Student code", "College", "Course" and "Academic year"
    And I see "Verification" with the verification code and QR payload

  Scenario: Student ID cannot be loaded
    Given the student ID cannot be loaded
    Then I see "Student ID unavailable"
    And I see "Try again"
    When I choose "Try again"
    Then it loads again

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Student ID" page
    Then I see "Sign in as a student to view your Digital Student ID."
