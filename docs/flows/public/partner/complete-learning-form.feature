@flow:PUB-APPLY-LEARNING @role:public @missing-ui
Feature: Complete the Learning Partner form
  As an applicant I want to complete the Learning Partner form with a clear outcome.

  Background:
    Given I am on the public site and I open Partner With Us → Learning Partner

  Scenario: Track fields
    When I select Learning Partner
    Then I see these instructions: Choose Training institute, Coaching centre, Online learning provider, Corporate academy or Other. Select Coaching, Skills training, Certification or Other.

  Scenario: Dependent questions
    When I choose the applicable options
    Then the form applies these rules: Certification requires Own organisation or a named External issuer. Subjects include Technology, Business, Languages, Exam preparation, Design, Vocational skills or Other. Online clears venues. In person and Hybrid require training state and city. Free, Paid or Both determines whether fee and refund details are required in interests.

  Scenario: Missing answers
    When I select Certification without identifying the issuer or Hybrid without a location
    Then I must correct the relevant field before review

  Scenario: Declaration
    When I reach the final review
    Then I must accept this statement: I represent this provider and will describe certification, fees and refund terms accurately.

  Scenario: Consent refused
    When I leave the required declaration unticked
    Then I cannot submit and no access is granted
