@flow:PUB-APPLY-COLLEGE @role:public @missing-ui
Feature: Complete the College Partner form
  As an applicant I want to complete the College Partner form with a clear outcome.

  Background:
    Given I am on the public site and I open Partner With Us → College Partner

  Scenario: Track fields
    When I select College Partner
    Then I see these instructions: Choose College, University, Polytechnic or Other. Search institution by name and district. Select campus or enter missing legal name and campus. Require website and institutional email.

  Scenario: Dependent questions
    When I choose the applicable options
    Then the form applies these rules: Affiliated requires the awarding university. Self-awarding uses the institution name. Other requires details. Listing requires New or Update. Admissions requires intake year and programme areas. Counselling requires languages.

  Scenario: Missing answers
    When I use a personal email or omit the awarding body
    Then I must correct the relevant field before review

  Scenario: Declaration
    When I reach the final review
    Then I must accept this statement: I am authorised to represent this institution and confirm the campus and awarding body are accurate.

  Scenario: Consent refused
    When I leave the required declaration unticked
    Then I cannot submit and no access is granted
