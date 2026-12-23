@flow:STU-PASSPORT-VIEW @role:student @ui-verified
Feature: View the admission passport
  As a student I want one page that shows my identity, verification and applications so that I can prove my status at a glance.

  Background:
    Given I am signed in as a student and I open the "Admission Passport" page

  Scenario: Student sees the passport
    Then I see my badges "Email verified" or "Email not verified", "Mobile verified" or "Mobile not verified", "ID verified" or "ID pending"
    And I see my admission number and college when I have a confirmed admission
    And I see the "Print passport" and "Applications" buttons

  Scenario: Student reads identity and verification
    Then under "Identity" I see "Email", "Mobile", "Date of birth", "State", "12th marks" and "Entrance exam"
    And under "Verification" I see "Email", "Mobile" and "Identity document" with a tick or a pending hint
    And missing values show "Not provided"

  Scenario: Visitor who is not a student
    Given I am signed out
    When I open the "Admission Passport" page
    Then I am asked to sign in as a student
