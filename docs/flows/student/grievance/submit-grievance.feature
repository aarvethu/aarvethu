@flow:STU-GRIEVANCE-SUBMIT @role:student @ui-verified
Feature: Submit an academic grievance
  As a student I want to raise an academic grievance so that an official can look into my complaint.

  Background:
    Given I am signed in as a student and I open the "Academic Grievance" page

  Scenario: Student raises a grievance
    Then I see "Academic Grievance" and "New grievance"
    When I type a subject in "Subject (3–200 characters)"
    And I describe the issue in "Describe the issue (10–4000 characters)"
    And I submit it
    Then the grievance appears in my list with its subject, date and status
    And I see "Resolution:" once an official has answered

  Scenario: Student enters too little text
    When I submit with a subject shorter than 3 characters or a description shorter than 10 characters
    Then the form refuses it and nothing is sent

  Scenario: Student has no grievances yet
    Given I have never raised a grievance
    Then I see "You have not raised any academic grievances."

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Academic Grievance" page
    Then I am asked to sign in as a student
