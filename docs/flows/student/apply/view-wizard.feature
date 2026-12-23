@flow:STU-APPLY-VIEW @role:student @ui-verified
Feature: View the application wizard
  As a student I want a guided application form so that I can apply to a course one step at a time.

  Background:
    Given I am signed in as a student and I choose "Apply now" on a verified college profile

  Scenario: Student sees the wizard
    Then I see the steps "Eligibility", "Your details", "Application fee" and "Review & finish"
    And I see the college name, course and fee
    And I see "Information Listing — guidance only. Applications are not accepted for this college." never appears for a verified college

  Scenario: Student opens an information listing
    Given I open the application link for an "AARVETHU Information Listing"
    Then I see "Information Listing — Guidance Only"
    And I see "Get free guidance" and "Back to college profile"
    And no form is shown

  Scenario: College or course cannot be found
    Given the college or course in the link no longer exists
    Then I see "College not found."
    And I see "Back to college profile"

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the application link
    Then I am asked to sign in as a student
